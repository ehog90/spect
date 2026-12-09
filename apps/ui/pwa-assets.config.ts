import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Matches the opaque background of the source icon so maskable/apple padding blends in.
const backgroundColor = '#f99c1c';

export default defineConfig({
  headLinkOptions: {
    preset: '2023',
  },
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: backgroundColor },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: backgroundColor },
    },
  },
  images: ['src/assets/spect-icon-raw.svg'],
});
