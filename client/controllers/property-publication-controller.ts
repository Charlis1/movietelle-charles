import {
  httpGetPropertyPublication,
  httpResubmitPropertyPublication,
  httpSubmitPropertyPublication,
  type PropertyPublicationSummary,
} from "@/services/repositories/property-publication-api";

export type { PropertyPublicationSummary };

export function fetchPropertyPublication(
  propertyId: string,
): Promise<PropertyPublicationSummary> {
  return httpGetPropertyPublication(propertyId);
}

export function submitPropertyPublication(propertyId: string) {
  return httpSubmitPropertyPublication(propertyId);
}

export function resubmitPropertyPublication(propertyId: string) {
  return httpResubmitPropertyPublication(propertyId);
}
