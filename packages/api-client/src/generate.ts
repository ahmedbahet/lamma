import { writeFileSync } from 'node:fs';
import { openApi } from '@lamma/validation';
writeFileSync(new URL('../openapi.json', import.meta.url), JSON.stringify(openApi, null, 2) + '\n');
