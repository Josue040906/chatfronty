import { apiGet } from './client';
import { getStructure } from './organisation';

export async function getDashboardData() {
  const [
    employeesResponse,
    servicesResponse,
    postesResponse,
    structure,
  ] = await Promise.all([
    apiGet('/api/employes'),
    apiGet('/api/services'),
    apiGet('/api/postes'),
    getStructure(),
  ]);

  return {
    employees: Array.isArray(employeesResponse)
      ? employeesResponse
      : employeesResponse.value || [],

    services: Array.isArray(servicesResponse)
      ? servicesResponse
      : servicesResponse.value || [],

    postes: Array.isArray(postesResponse)
      ? postesResponse
      : postesResponse.value || [],

    structure,
  };
}