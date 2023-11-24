Feature: Add new watched forum
    Scenario: Add new watched forum
        Given I am on the watch settings page
        Then I should see the section title
        Given Clicking on the watched forums accordion
        Given Clicking on the add new forum button
        Given Fill forum data
        Given Click on save forum details
        Then Forum Editor dialog should close