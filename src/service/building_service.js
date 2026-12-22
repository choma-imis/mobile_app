import client from '../axios';
import { URLS } from '../core/constants/urls';

const LINK_FALLBACK_TTL_MS = 10 * 60 * 1000;
const LINK_EXPIRY_MARGIN_MS = 30 * 60 * 1000;
const wmsLinkCache = new Map();

/**
 * Signed WMS links stay valid for hours, so they are reused between map screens
 * instead of being requested again each time a map opens.
 */
const getWmsLink = url => {
  const cached = wmsLinkCache.get(url);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.request;
  }

  const entry = { expiresAt: Date.now() + LINK_FALLBACK_TTL_MS };
  entry.request = client.get(url).then(
    response => {
      const exp = JSON.stringify(response?.data ?? '').match(/[?&]exp=(\d+)/);
      if (exp) {
        entry.expiresAt = Number(exp[1]) * 1000 - LINK_EXPIRY_MARGIN_MS;
      }
      return response;
    },
    error => {
      wmsLinkCache.delete(url);
      throw error;
    },
  );
  wmsLinkCache.set(url, entry);
  return entry.request;
};

export const extractWmsUrl = (responseData, preferredKeys = []) => {
  if (!responseData) {
    return '';
  }
  const baseUrl = responseData.baseUrl || responseData.base_url || '';
  const data = responseData.data;

  if (typeof data === 'string') {
    return data.startsWith('http') ? data : `${baseUrl}${data}`;
  }

  if (data && typeof data === 'object') {
    for (const key of preferredKeys) {
      if (data[key] && typeof data[key] === 'string') {
        return data[key].startsWith('http')
          ? data[key]
          : `${baseUrl}${data[key]}`;
      }
    }
    if (data.wmslinks && typeof data.wmslinks === 'string') {
      return data.wmslinks.startsWith('http')
        ? data.wmslinks
        : `${baseUrl}${data.wmslinks}`;
    }
    const firstStringValue = Object.values(data).find(
      v => typeof v === 'string' && v.length > 0,
    );
    if (firstStringValue) {
      return firstStringValue.startsWith('http')
        ? firstStringValue
        : `${baseUrl}${firstStringValue}`;
    }
  }

  return '';
};

export const uploadBuildingData = async data => {
  return await client.post(URLS.uploadBuildingData, data);
};

export const uploadContainmentData = async data => {
  return await client.post(URLS.uploadContainmentData, data);
};

export const getBuildingWmslink = async () => {
  return await getWmsLink(URLS.wsBuildingLink);
};

export const getContainmentWmslink = async () => {
  return await getWmsLink(URLS.wsContainmentLink);
};

export const getRoadWmsLink = async () => {
  return await getWmsLink(URLS.wsRoadLink);
};

export const getWardWmsLink = async () => {
  return await getWmsLink(URLS.wsWardLink);
};

export const getSewerWmsLink = async () => {
  return await getWmsLink(URLS.wsSewerLink);
};

export const getWaterSupplyWmsLink = async () => {
  return await getWmsLink(URLS.wsWaterSupplyLink);
};

export const getBuildings = async () => {
  return await client.get(URLS.buildingCode);
};

export const getSewerCode = async () => {
  return await client.get(URLS.sewerCode);
};

export const getBuildingFormFields = async () => {
  return await client.get(URLS.buildingFormFields);
};

export const storeBuilding = async formData => {
  return await client.post(URLS.storeBuilding, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000,
  });
};

export const getContainmentsByBin = async bin => {
  const res = await client.get(
    `${URLS.householdContainments}/${encodeURIComponent(bin)}/containments`,
  );
  return res.data?.containments || [];
};

export const getContainmentFormFields = async () => {
  return await client.get(URLS.containmentFormFields);
};

export const addContainmentToBuilding = async (bin, payload) => {
  return await client.post(
    `${URLS.addContainment}/${encodeURIComponent(bin)}`,
    payload,
    { timeout: 60000 },
  );
};
