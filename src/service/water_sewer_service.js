import client from '../axios';
import { URLS } from '../core/constants/urls';

export const getBuildingByPoint = async (lat, lng) => {
  return await client.get(URLS.mapBuildingByPoint, {
    params: { lat, lng },
  });
};

export const getWaterSewerFormFields = async (params = {}) => {
  const cleanParams = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== '') {
      cleanParams[key] = value;
    }
  });
  return await client.get(URLS.waterSewerFormFields, {
    params: cleanParams,
  });
};

export const saveWaterSewerCustomer = async payload => {
  return await client.post(URLS.waterSewerSave, payload, {
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: 30000,
  });
};

export const getWaterSewerCustomers = async ({
  page = 1,
  per_page = 25,
  q = '',
} = {}) => {
  const params = { page, per_page };
  if (q && String(q).trim() !== '') {
    params.q = String(q).trim();
  }
  return await client.get(URLS.waterSewerCustomers, { params });
};

/**
 * Fetches customer detail using either a returned `view_path` (e.g.
 * `/api/water-and-sewer-customers/CH00000001` or
 * `/api/water-and-sewer-customers/by-draft/{reference}`) or a raw meter_no.
 */
export const getWaterSewerCustomerDetail = async viewPathOrMeterNo => {
  if (!viewPathOrMeterNo) {
    throw new Error('Customer view path or meter number is required');
  }
  const raw = String(viewPathOrMeterNo).trim();
  let path = raw;

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    return await client.get(raw);
  }
  if (raw.startsWith('/api/')) {
    path = raw.replace(/^\/api\//, '');
  } else if (raw.startsWith('api/')) {
    path = raw.replace(/^api\//, '');
  } else if (!raw.startsWith('water-and-sewer-customers/')) {
    path = `${URLS.waterSewerCustomers}/${encodeURIComponent(raw)}`;
  }

  return await client.get(path);
};
