import { importProvidersFrom, provideZonelessChangeDetection } from '@angular/core';
import { applicationConfig, type Decorator, type Preview } from '@storybook/angular';
import { FontAwesomeFasModule } from '../src/app/font-awesome-fas.module';

// The app themes via a class on <html> (see ThemeService / _palette.scss).
const withTheme: Decorator = (story, context) => {
   const root = document.documentElement.classList;
   root.remove('dark', 'light');
   root.add(context.globals['theme'] === 'light' ? 'light' : 'dark');
   return story();
};

const preview: Preview = {
   decorators: [
      applicationConfig({
         providers: [provideZonelessChangeDetection(), importProvidersFrom(FontAwesomeFasModule)],
      }),
      withTheme,
   ],
   initialGlobals: { theme: 'dark' },
   globalTypes: {
      theme: {
         description: 'App theme',
         toolbar: {
            title: 'Theme',
            icon: 'circlehollow',
            items: ['dark', 'light'],
            dynamicTitle: true,
         },
      },
   },
   parameters: {
      layout: 'padded',
      backgrounds: { disabled: true },
   },
};

export default preview;
