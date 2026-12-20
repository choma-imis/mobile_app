import client from '../axios';
import { URLS } from '../core/constants/urls';

export const getHouseholdFormFields = async (bin = null) => {
  const params = {};
  if (bin !== null && bin !== undefined && String(bin).trim() !== '') {
    params.bin = String(bin);
  }
  return await client.get(URLS.householdFormFields, { params });
};

export const storeHousehold = async formData => {
  return await client.post(URLS.storeHousehold, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000,
  });
};
