import client from "../axios";
import { URLS } from "../core/constants/urls";

export const emptyingService = async () => {
  return await client.get(URLS.emptyingService);
};

/**
 * assessed-applications is paginated (200 per page at most) and unordered, so
 * every page is needed to be sure no application is missing from the list.
 */
export const getAllEmptyingApplications = async () => {
  const applications = new Map();
  let page = 1;
  let lastPage = 1;
  do {
    const { data: body } = await client.get(URLS.emptyingService, {
      params: { page, per_page: 200 },
    });
    if (!body?.success) {
      throw new Error(body?.message || "Failed to load applications.");
    }
    body.data.applications.forEach((item) => applications.set(item.id, item));
    lastPage = body.data.pagination?.last_page ?? 1;
    page += 1;
  } while (page <= lastPage);
  return [...applications.values()];
};

export const assessmentService = async () => {
  return await client.get(URLS.assessment);
};
export const serviceProviderAPI = async () => {
  return await client.get(URLS.serviceProviders);
};
export const getEmptyingFormFields = async (applicationId) => {
  return await client.get(`${URLS.emptyingFormFields}/${applicationId}`);
};
export const saveEmptyingServiceAPI = async (formData) => {
  return await client.post(URLS.saveEmptyingService, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 60000,
  });
};

export const saveAssessmentServiceAPI = async (data) => {
  return await client.post(URLS.saveAssessment, data);
};

export const vacutugTypesAPI = async () => {
  return await client.get(URLS.vacutugTypes);
};

//Language
export const getLanguagesList = async () => {
  return await client.get(URLS.getLanguages);
};
export const getContentsLabel = async (lang) => {
  return await client.get(`${URLS.getContentsLabel}/${lang}`);
};

export const resolveAnfApplication = async (
  applicationId,
  { bin, containment_id }
) => {
  return await client.patch(`${URLS.resolveAnf}/${applicationId}/resolve-anf`, {
    bin: String(bin),
    containment_id: String(containment_id),
  });
};
