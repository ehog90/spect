import { expect } from 'chai';
import { Before, Given, Then } from 'cucumber';

import { WatchSettingsPage } from '../watch-settings.po';

let page: WatchSettingsPage;

Before(async () => {
   page = new WatchSettingsPage();
});

Given(/^I am on the watch settings page$/, async () => {
   await page.navigateToWatchSettings();
});
Then(/^I should see the section title$/, async () => {
   expect(await (await page.getSectionTitle()).toLocaleLowerCase()).to.equal('megfigyelés');
});
Given(/^Clicking on the watched forums accordion$/, async () => {
   await page.clickOnWatchedForumsAccordion();
});
Given(/^Clicking on the add new forum button$/, async () => {
   await page.clickOnAddNewForum();
});
Given(/^Fill forum data$/, async () => {
   await page.fillForumData();
});
Given(/^Click on save forum details$/, async () => {
   await page.saveForumDetails();
});
Then(/^Forum Editor dialog should close$/, async () => {
   expect(await await page.getFullScreenDialogWrapper().isPresent()).to.equal(false);
});
