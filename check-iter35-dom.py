#!/usr/bin/env python3
"""Iteration 35 DOM check: the v1.36 growth-regression fix renders in the methodology,
and the board itself is untouched."""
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
    # Fix: growth regression restated from the all-119 sample
    print("new R2 sentence renders:", "adding 7-day growth leaves R² essentially unchanged, 0.14 without it and 0.15 with it" in method)
    print("new t = -0.71 renders:", "t = −0.71" in method)
    print("old R2 0.09 sentence gone:", "leaves R² at 0.09" not in body)
    print("old t = -0.13 gone:", "t = −0.13" not in body)
    # Board untouched
    print("multiples table rows:", page.eval_on_selector_all("#mult-rows tr", "els => els.length"), "(expect 47)")
    print("board rows rendered:", page.eval_on_selector_all("#rows tr", "els => els.length"), "(expect 198)")
    print("legend:", page.inner_text("#legend"))
    page.click("#rows tr[data-slug='sentora-curator']")
    page.wait_for_selector("#detail:not([hidden])")
    page.wait_for_timeout(300)
    print("Sentora detail tables:", page.eval_on_selector_all("#detail table", "els => els.length"), "(expect 2)")
    print("Sentora detail rows:", page.eval_on_selector_all("#detail table tbody tr", "els => els.length"), "(expect 122 = 3 model + 119 global peers)")
    print("console errors:", errors)
    browser.close()
