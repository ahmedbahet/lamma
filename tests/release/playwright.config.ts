import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'.', workers:1, retries:0, use:{trace:'off'}});
