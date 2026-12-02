import json
import os
import subprocess
import sys
import unittest

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PYTHON_DIR = os.path.join(ROOT_DIR, "python")
CLI_PATH = os.path.join(PYTHON_DIR, "chatgpt_doctor.py")

if PYTHON_DIR not in sys.path:
    sys.path.insert(0, PYTHON_DIR)

import chatgpt_doctor as doc  # noqa: E402


class TestChatgptDoctor(unittest.TestCase):
    def test_parse_cloudflare_trace(self):
        sample = "fl=21f\nh=chatgpt.com\nip=203.0.113.42\ncolo=NRT\nloc=JP\nwarp=off\ntls=TLSv1.3\n"
        parsed = doc.parse_cloudflare_trace(sample)
        self.assertEqual(parsed["ip"], "203.0.113.42")
        self.assertEqual(parsed["loc"], "JP")
        self.assertEqual(parsed["colo"], "NRT")
        self.assertEqual(parsed["warp"], "off")

    def test_classify_region(self):
        self.assertEqual(doc.classify_region("HK", "HKG")["status"], "unsupported")
        self.assertEqual(doc.classify_region("CN", "SHA")["status"], "unsupported")
        self.assertEqual(doc.classify_region("MO", "MFM")["status"], "unsupported")
        self.assertEqual(doc.classify_region("RU", "DME")["status"], "unsupported")

        jp = doc.classify_region("JP", "NRT")
        self.assertEqual(jp["status"], "supported")
        self.assertFalse(jp["coloWarning"])

        us_hkg = doc.classify_region("US", "HKG")
        self.assertEqual(us_hkg["status"], "supported")
        self.assertTrue(us_hkg["coloWarning"])

    def test_interpret_pow_difficulty(self):
        self.assertEqual(doc.interpret_pow_difficulty("000032")["tier"], "Clean")
        self.assertEqual(doc.interpret_pow_difficulty("0x000040")["tier"], "Clean")
        self.assertEqual(doc.interpret_pow_difficulty("000008")["tier"], "Mild Scrutiny")
        self.assertEqual(doc.interpret_pow_difficulty("000002")["tier"], "High PoW Degradation Risk")
        self.assertEqual(doc.interpret_pow_difficulty("000000")["tier"], "Severe Risk")
        self.assertFalse(doc.interpret_pow_difficulty("zzzz")["valid"])

    def test_classify_asn_risk(self):
        do_risk = doc.classify_asn_risk(asn="AS14061", org="DigitalOcean, LLC")
        self.assertEqual(do_risk["type"], "datacenter")
        self.assertEqual(do_risk["matchedKeyword"], "digitalocean")

        vultr_risk = doc.classify_asn_risk(asn="AS20473", isp="Vultr Holdings")
        self.assertEqual(vultr_risk["type"], "datacenter")

        res_isp = doc.classify_asn_risk(asn="AS7922", org="Comcast Cable Communications")
        self.assertEqual(res_isp["type"], "residential_isp")
        self.assertEqual(res_isp["riskLevel"], "low")

    def test_exit_consistency(self):
        ok = doc.check_ip_exit_consistency(trace_ip="198.51.100.10", ipv4="198.51.100.10")
        self.assertEqual(ok["status"], "consistent")

        mismatch = doc.check_ip_exit_consistency(trace_ip="198.51.100.10", ipv4="203.0.113.5")
        self.assertEqual(mismatch["status"], "mismatch")

    def test_calculate_vat_net_cost(self):
        res = doc.calculate_vat_net_cost(seats=5, unit_price=1520, tax_rate=0.06)
        self.assertEqual(res["grossTotal"], 7600.0)
        self.assertEqual(res["netExTaxTotal"], 7169.81)
        self.assertEqual(res["deductibleVatTotal"], 430.19)
        self.assertEqual(res["effectiveUnitNetCost"], 1433.96)
        self.assertEqual(res["vatPerSeat"], 86.04)

        cmp = doc.calculate_vat_net_cost(seats=5, unit_price=1520, tax_rate=0.06, normal_unit_price=1480)
        self.assertEqual(cmp["normalComparison"]["netSavingsWithSpecialVat"], 230.19)

    def test_compute_health_score(self):
        clean = doc.compute_health_score(
            region_check=doc.classify_region("JP", "NRT"),
            trace={"warp": "off"},
            ip_risk=doc.classify_asn_risk(asn="AS17676", org="SoftBank BB Corp."),
            exit_consistency=doc.check_ip_exit_consistency(trace_ip="198.51.100.5", ipv4="198.51.100.5"),
            endpoints=[{"label": "ChatGPT", "url": "https://chatgpt.com/cdn-cgi/trace", "reachable": True, "status": 200, "latencyMs": 120}],
            pow_check=doc.interpret_pow_difficulty("000032"),
        )
        self.assertEqual(clean["score"], 100)
        self.assertEqual(clean["grade"], "A")

        bad = doc.compute_health_score(
            region_check=doc.classify_region("HK", "HKG"),
            trace={"warp": "on"},
            ip_risk=doc.classify_asn_risk(asn="AS14061", org="DigitalOcean, LLC"),
            exit_consistency=doc.check_ip_exit_consistency(trace_ip="198.51.100.5", ipv4="203.0.113.1"),
            endpoints=[{"label": "ChatGPT", "url": "https://chatgpt.com/cdn-cgi/trace", "reachable": True, "status": 403, "latencyMs": 220}],
            pow_check=doc.interpret_pow_difficulty("000002"),
        )
        self.assertEqual(bad["score"], 0)
        self.assertEqual(bad["grade"], "F")

    def test_cli_json_smoke(self):
        proc = subprocess.run(
            [sys.executable, CLI_PATH, "--offline", "--pow", "000002", "--json"],
            check=True,
            capture_output=True,
            text=True,
        )
        parsed = json.loads(proc.stdout)
        self.assertEqual(parsed["powCheck"]["normalizedHex"], "000002")
        self.assertEqual(parsed["health"]["score"], 75)

        vat_proc = subprocess.run(
            [sys.executable, CLI_PATH, "--vat-calc", "--seats", "5", "--unit-price", "1520", "--tax-rate", "0.06", "--json"],
            check=True,
            capture_output=True,
            text=True,
        )
        parsed_vat = json.loads(vat_proc.stdout)
        self.assertEqual(parsed_vat["vat"]["grossTotal"], 7600.0)
        self.assertEqual(parsed_vat["vat"]["netExTaxTotal"], 7169.81)


if __name__ == "__main__":
    unittest.main()
