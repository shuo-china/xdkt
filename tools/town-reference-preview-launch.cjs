// The skill's verifier uses Playwright's default downloaded Chromium. Select
// the installed system Chrome in its independent headless test process instead.
// This preload changes no skill file, user profile or native runtime code.
const {chromium}=require('playwright');
const launch=chromium.launch.bind(chromium);
chromium.launch=options=>launch({...options,channel:'chrome'});
