import client from '../axios';
import { URLS } from '../core/constants/urls';

export const getAssessedSludgeApplications = async (params = {}) => {
  return await client.get(URLS.sludgeApplications, { params });
};

export const getSludgeDisposalFormFields = async applicationId => {
  return await client.get(`${URLS.sludgeFormFields}/${applicationId}`);
};

export const saveSludgeCollection = async payload => {
  return await client.post(URLS.saveSludge, payload, {
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: 30000,
  });
};
