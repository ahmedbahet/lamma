import { dataExportView, privacyRequestDone, requestAccountDeletion, requestDataExport, sharedExport } from '@lamma/validation';
import { call } from './profiles';

const path = 'settings/privacy-rights/';
export const privacyRights = {
  get: () => call(path + 'export', dataExportView),
  download: () => call(path + 'export/download', sharedExport, {}),
  requestExport: (password: string) =>
    call(path + 'export', privacyRequestDone, requestDataExport.parse({ password })),
  requestDeletion: (password: string) =>
    call(path + 'deletion', privacyRequestDone, requestAccountDeletion.parse({ password, confirmed: true })),
};
