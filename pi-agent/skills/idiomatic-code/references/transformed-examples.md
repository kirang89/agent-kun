# Transformed Examples

These are directly reusable examples of the style this skill should produce.

## Happy Path: Split Generic Behavior By Meaning

### Before

```ts
type SaveNamespaceInput = {
  mode: "create" | "rename";
  namespaceId?: string;
  displayName: string;
  notifyMembers?: boolean;
};

export async function saveNamespace(input: SaveNamespaceInput) {
  if (input.mode === "create") {
    return createNamespace(input.displayName, input.notifyMembers === true);
  }

  return renameNamespaceRecord(
    input.namespaceId!,
    input.displayName,
    input.notifyMembers === true,
  );
}
```

### After

```ts
export type CreateNamespaceInput = {
  displayName: string;
  notifyMembers: boolean;
};

export async function createNamespace(input: CreateNamespaceInput) {
  return createNamespaceRecord(input.displayName, input.notifyMembers);
}

export type RenameNamespaceInput = {
  namespaceId: string;
  displayName: string;
  notifyMembers: boolean;
};

export async function renameNamespace(input: RenameNamespaceInput) {
  return renameNamespaceRecord(
    input.namespaceId,
    input.displayName,
    input.notifyMembers,
  );
}
```

Why this is better:

- Create and rename are different jobs, so they get different names.
- Required fields are obvious.
- Callers no longer infer behavior from `mode` and optional ids.

## Convex Example: Separate Queries, Make Returns Visible

### Before

```ts
export const getNamespaceState = query({
  args: {
    slug: v.string(),
    includeMembers: v.boolean(),
    includeInvites: v.boolean(),
  },
  handler: async (ctx, args) => {
    const namespace = await loadNamespaceBySlug(ctx, args.slug);
    if (!namespace) {
      return null;
    }

    return {
      namespace,
      members: args.includeMembers ? await loadMembers(ctx, namespace._id) : [],
      invites: args.includeInvites ? await loadInvites(ctx, namespace._id) : [],
    };
  },
});
```

### After

```ts
export const getNamespaceProfile = query({
  args: { slug: v.string() },
  returns: v.union(namespaceProfileValidator, v.null()),
  handler: async (ctx, args) => {
    return loadNamespaceProfile(ctx, args.slug);
  },
});

export const listNamespaceMembers = query({
  args: { slug: v.string() },
  returns: v.union(v.array(namespaceMemberValidator), v.null()),
  handler: async (ctx, args) => {
    return loadNamespaceMembers(ctx, args.slug);
  },
});

export const listNamespaceInvites = query({
  args: { slug: v.string() },
  returns: v.union(v.array(namespaceInviteValidator), v.null()),
  handler: async (ctx, args) => {
    return loadNamespaceInvites(ctx, args.slug);
  },
});
```

Why this is better:

- Each exported query does one job.
- Consumers do not toggle behavior with booleans.
- The frontend gets precise generated types from `returns` validators.

## Server Action Example: Keep Framework Glue At The Edge

### Before

```ts
"use server";

export async function updateNamespaceAction(formData: FormData) {
  const namespaceId = String(formData.get("namespaceId"));
  const displayName = String(formData.get("displayName"));
  const visibility = String(formData.get("visibility"));

  return updateNamespaceInDatabase({
    namespaceId,
    displayName,
    visibility,
  });
}
```

### After

```ts
export type UpdateNamespaceInput = {
  namespaceId: string;
  displayName: string;
  visibility: VisibilityValue;
};

export async function updateNamespace(input: UpdateNamespaceInput) {
  return updateNamespaceInDatabase(input);
}
```

```ts
"use server";

import { updateNamespace } from "./namespace-service";

export async function submitNamespaceSettings(formData: FormData) {
  await updateNamespace({
    namespaceId: String(formData.get("namespaceId")),
    displayName: String(formData.get("displayName")),
    visibility: String(formData.get("visibility")) as VisibilityValue,
  });
}
```

Why this is better:

- The domain operation is a plain function with an explicit input type.
- The server action stays a thin transport wrapper.
- The exported name describes the business action, not the framework mechanism.

## Shared Contract Example: Export The Type And The Readable Constants

### Before

```ts
export type DocumentVisibility = "private" | "direct" | "public";

export function canListInFeed(visibility: DocumentVisibility) {
  return visibility === "public";
}
```

### After

```ts
export const Visibility = {
  PRIVATE: "private",
  DIRECT: "direct",
  PUBLIC: "public",
} as const;

export type VisibilityValue =
  (typeof Visibility)[keyof typeof Visibility];

export function canListInFeed(visibility: VisibilityValue) {
  return visibility === Visibility.PUBLIC;
}
```

Why this is better:

- The call site reads cleanly without repeating raw strings.
- The constant names make the public contract self-documenting.
- The type stays aligned with the exported values.

## Expected Failure Example: Prefer A Visible Contract

### Before

```ts
export async function getDocumentShareUrl(documentId: string) {
  const doc = await loadDocument(documentId);
  if (!doc) {
    return undefined;
  }

  if (doc.visibility === "private") {
    throw new Error("Document is not shareable");
  }

  return doc.sharedUrl;
}
```

### After

```ts
export type GetDocumentShareUrlResult =
  | { ok: true; sharedUrl: string }
  | { ok: false; error: "not_found" | "private_document" };

export async function getDocumentShareUrl(
  documentId: string,
): Promise<GetDocumentShareUrlResult> {
  const doc = await loadDocument(documentId);
  if (!doc) {
    return { ok: false, error: "not_found" };
  }

  if (doc.visibility === Visibility.PRIVATE) {
    return { ok: false, error: "private_document" };
  }

  return { ok: true, sharedUrl: doc.sharedUrl };
}
```

Why this is better:

- Expected failure modes are visible in the type.
- The caller no longer guesses between `undefined` and thrown errors.
- The function contract matches the business rules.
