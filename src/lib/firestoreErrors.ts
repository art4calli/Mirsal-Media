export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function createFirestoreErrorHandler(getCurrentUser: () => {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
  isAnonymous?: boolean | null;
  tenantId?: string | null;
  providerData?: Array<{ providerId?: string | null; email?: string | null }>;
} | null): (error: unknown, operationType: OperationType, path: string | null) => never {
  return function handleFirestoreError(
    error: unknown,
    operationType: OperationType,
    path: string | null,
  ): never {
    const currentUser = getCurrentUser();
    const errInfo: FirestoreErrorInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: currentUser?.uid ?? null,
        email: currentUser?.email ?? null,
        emailVerified: currentUser?.emailVerified ?? null,
        isAnonymous: currentUser?.isAnonymous ?? null,
        tenantId: currentUser?.tenantId ?? null,
        providerInfo:
          currentUser?.providerData?.map((provider) => ({
            providerId: provider.providerId ?? null,
            email: provider.email ?? null,
          })) ?? [],
      },
      operationType,
      path,
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  };
}
