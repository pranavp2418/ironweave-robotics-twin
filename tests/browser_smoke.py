from playwright.sync_api import sync_playwright
from pathlib import Path
import os, sys
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),headless=True,args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    page=browser.new_page(viewport={"width":1440,"height":1000},device_scale_factor=1)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(os.environ.get("IRONWEAVE_URL","http://127.0.0.1:8080/"),wait_until="networkidle",timeout=30000)
    page.wait_for_function("window.ironweave && window.ironweave.snapshot().tick>10")
    page.screenshot(path="/tmp/iw-home.png")
    page.get_by_role("button",name="Pause simulation").click()
    page.get_by_role("button",name="Inject LiDAR fault").click()
    assert "FAULT" in page.locator("#robotState").inner_text()
    page.get_by_role("button",name="Recover selected unit").click()
    assert "FAULT" not in page.locator("#robotState").inner_text()
    page.get_by_role("button",name="E-STOP",exact=False).first.click()
    assert "LATCHED" in page.locator("#simBadge").inner_text()
    page.locator("#estop").click()
    page.get_by_role("button",name="CAD & mechanics").click()
    page.wait_for_timeout(300)
    page.screenshot(path="/tmp/iw-cad.png")
    page.locator("#payload").fill("80")
    assert "LIMIT EXCEEDED" in page.locator("#designBadge").inner_text()
    page.get_by_role("button",name="Explode",exact=True).click()
    assert page.get_by_role("button",name="Assemble",exact=True).is_visible()
    page.get_by_role("button",name="Service & safety").click()
    page.get_by_role("button",name="Run acceptance checks").click()
    assert page.locator("#checks .pass").count()==6
    page.get_by_role("button",name="Performance").click()
    page.get_by_role("button",name="Run benchmark").click()
    assert "Run complete" in page.locator("#benchmarkResults").inner_text()
    page.screenshot(path="/tmp/iw-benchmark.png")
    page.get_by_role("button",name="Fleet & dispatch").click()
    assert page.locator("#fleetRows tr").count()==8
    page.get_by_role("button",name="Architecture").click()
    assert page.get_by_text("End-to-end system architecture").is_visible()
    for asset in ["iw-amr-01.step","iw-amr-01.stl","iw-amr-01.urdf","bom.csv","validation.json"]:
        assert page.request.get(page.url+"assets/"+asset).ok,asset
    assert not errors,errors
    print("Browser smoke passed: 6 views, telemetry, fault/recovery, E-stop, CAD parameter change, exploded view, 6 commissioning checks, benchmark, asset downloads.")
    browser.close()
