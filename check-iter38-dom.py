#!/usr/bin/env python3
"""Iteration 38 DOM check: the v1.38 methodology sentence now states the pooled chains
number, the board itself is untouched (board byte-identical), and the README/model
fixes are text-only (not rendered)."""
import os
from playwright.sync_api import sync_playwright

OUT = os.path.expanduser("~/workspace/makefun/token-radar/out")
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("file://" + os.path.join(OUT, "dashboard", "index.html"))
    page.wait_for_selector("#rows tr")
    page.wait_for_timeout(400)
    method = page.inner_text("section.method")
    body = page.inner_text("body")
    # Fix 3: pooled chains number now stated in the methodology
    print("pooled chains sentence renders:", "pooled +0.02 for growth and \u22120.03 for the chain count" in method)
    print("old pooled-only sentence gone:", "pooled +0.02, demeaning" in method)
    # Board untouched
    print("multiples table rows:", page.eval_on_selector_all("#mult-rows tr", "els => els.length"), "(expect 47)")
    print("board rows rendered:", page.eval_on_selector_all("#rows tr", "els => els.length"), "(expect 198)")
    print("legend:", page.inner_text("#legend"))
    print("stats:", page.inner_text("#stats").replace("\n", " | "))
    page.click("#rows tr[data-slug='sentora-curator']")
    page.wait_for_selector("#detail:not([hidden])")
    page.wait_for_timeout(300)
    print("Sentora detail tables:", page.eval_on_selector_all("#detail table", "els => els.length"), "(expect 2)")
    print("Sentora detail rows:", page.eval_on_selector_all("#detail table tbody tr", "els => els.length"), "(expect 122 = 3 model + 119 global peers)")
    # a Wait row detail still renders 6 steps
    page.click("#detail-close")
    page.wait_for_timeout(200)
    page.click("#rows tr[data-slug='polymarket-international']")
    page.wait_for_selector("#detail:not([hidden])")
    page.wait_for_timeout(300)
    print("Polymarket detail steps:", page.eval_on_selector_all("#detail ol.steps li", "els => els.length"), "(expect 6)")
    print("Polymarket re-check 2027-02-14:", "2027-02-14" in page.inner_text("#detail"))
    print("console errors:", errors)
    browser.close()
