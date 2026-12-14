// The portable map verifier uses this project's installed Chrome and Playwright.
const {chromium}=require('playwright');
const launch=chromium.launch.bind(chromium);
chromium.launch=options=>launch({...options,channel:'chrome'});
