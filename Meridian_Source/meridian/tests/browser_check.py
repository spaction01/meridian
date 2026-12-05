from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000},timezone_id='Europe/London')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('file:///mnt/data/Meridian.html')
    page.locator('#calendar .chip').first.wait_for()
    assert page.locator('#calendar .chip').count()==5
    page.screenshot(path='/mnt/data/meridian-preview.png',full_page=True)
    page.locator('#source').fill('Practice spelling 2026-12-10 20:00 to 20:30')
    assert page.locator('#save').is_enabled()
    page.locator('#save').click()
    assert page.locator('#calendar .chip').count()==6
    page.locator('#undo').click()
    assert page.locator('#calendar .chip').count()==5
    page.locator('#source').fill('Study 2026-12-11 20:00 to 20:30')
    page.locator('#save').click()
    page.reload()
    assert page.locator('#calendar .chip').count()==6
    page.get_by_role('button',name='Week',exact=True).click()
    page.get_by_role('button',name='Day',exact=True).click()
    page.get_by_role('button',name='Agenda',exact=True).click()
    page.get_by_role('button',name='Month',exact=True).click()
    page.set_viewport_size({'width':375,'height':812})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    browser.close()
    print('Browser checks passed: seed, capture, undo, reload, views, mobile width, no runtime errors.')
