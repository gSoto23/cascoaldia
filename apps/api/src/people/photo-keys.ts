/** Where the store keeps a photo: whole, and small for the lists. */
export const photoKeys = (companyId: string, photoId: string) => ({
  full: `${companyId}/photos/${photoId}.jpg`,
  small: `${companyId}/photos/${photoId}-small.webp`,
});
