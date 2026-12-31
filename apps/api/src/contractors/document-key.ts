/** Where the store keeps a document. */
export const documentKey = (companyId: string, id: string) => `${companyId}/documents/${id}`;
