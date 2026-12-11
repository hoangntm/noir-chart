import angular from '@analogjs/astro-angular';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://chart.noir.io.vn',
  integrations: [mdx(), react(), angular()],
});
