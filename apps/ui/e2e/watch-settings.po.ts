import { browser, by } from 'protractor';

import { randomIntBetween } from '../src/app/helpers/number.helper';

export class WatchSettingsPage {
   private randomVal: string;

   constructor() {
      this.randomVal = 'e2e_' + randomIntBetween(10000, 99999).toString();
   }

   public async sleep(n: number) {
      await browser.sleep(n);
   }

   public navigateToWatchSettings() {
      return browser.get('#/watch-settings');
   }

   public getSectionTitle() {
      return browser.element(by.css('regor-watch-settings > h2')).getText();
   }

   public clickOnWatchedForumsAccordion() {
      return browser.element(by.css('#accordion-watched-forums .card-header')).click();
   }
   public async clickOnAddNewForum() {
      await browser.sleep(1000);
      return browser.element(by.css('#new-watched-forum')).click();
   }

   public async fillForumData() {
      await browser.element(by.name('disqusId')).sendKeys(`forumId_${this.randomVal}`);
      await browser.element(by.name('name')).sendKeys(`forumName_${this.randomVal}`);
      await browser.sleep(1000);
   }

   public saveForumDetails() {
      browser.element(by.id('save-forum-details')).click();
   }

   public isDialogPresent() {
      return browser.element(by.css('regor-forum-editor-dialog')).isPresent();
   }

   public getFullScreenDialogWrapper() {
      return browser.element(by.css('regor-full-screen-dialog-wrapper'));
   }
}
