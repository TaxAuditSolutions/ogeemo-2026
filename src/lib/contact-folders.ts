/**
 * Helpers for deciding which folder a contact belongs to when the user has not
 * chosen one explicitly.
 *
 * "Other" is a mandated system folder (see `ensureSystemFolders`) and it
 * doubles as the neutral "not filed yet" bucket. Positional fallbacks are
 * avoided because folder sorting should not determine the contact default.
 */

export const DEFAULT_CONTACT_FOLDER_NAME = 'Miscellaneous';

export interface ContactFolderOption {
    id: string;
    name: string;
    isSystem?: boolean;
}

/**
 * Returns the id of the folder a new contact should default to, or `undefined`
 * when the tenant has no folders at all.
 *
 * Precedence: the system "Other" folder, then any folder named
 * "Other", then the first folder in the supplied list.
 */
export function resolveDefaultContactFolderId(
    folders: ReadonlyArray<ContactFolderOption>,
): string | undefined {
    if (folders.length === 0) return undefined;

    const wanted = DEFAULT_CONTACT_FOLDER_NAME.toLowerCase();
    const isNamedDefault = (folder: ContactFolderOption) => folder.name.trim().toLowerCase() === wanted;
    const isNamedLegacy = (folder: ContactFolderOption) => folder.name.trim().toLowerCase() === 'other';
    const systemMatch =
        folders.find((folder) => folder.isSystem === true && isNamedDefault(folder)) ??
        folders.find((folder) => folder.isSystem === true && isNamedLegacy(folder));

    return (systemMatch ?? folders.find(isNamedDefault) ?? folders.find(isNamedLegacy) ?? folders[0]).id;
}

/**
 * Resolves any folder reference (folder ID, folder name, or hierarchical path)
 * to the exact tenant folder option.
 */
export function findMatchingContactFolder(
    wanted: unknown,
    folders: ReadonlyArray<ContactFolderOption>,
): ContactFolderOption | undefined {
    if (!wanted || typeof wanted !== 'string') return undefined;
    const normalized = wanted.trim().toLowerCase();
    if (!normalized) return undefined;

    // 1. Exact or case-insensitive match on folder id
    const byId = folders.find((f) => f.id.toLowerCase() === normalized);
    if (byId) return byId;

    // 2. Exact or case-insensitive match on full folder name
    const byName = folders.find((f) => f.name.trim().toLowerCase() === normalized);
    if (byName) return byName;

    // 3. Match on the last segment of hierarchical paths (e.g. "Workers / Employees" -> "Employees")
    const lastSegment = normalized.split('/').pop()?.trim();
    if (lastSegment) {
        const bySegment = folders.find((f) => f.name.trim().toLowerCase() === lastSegment);
        if (bySegment) return bySegment;
    }

    // 4. Backward-compatible alias: "Other" -> "Miscellaneous"
    if (normalized === 'other' || lastSegment === 'other') {
        const byMisc = folders.find((f) => f.name.trim().toLowerCase() === 'miscellaneous');
        if (byMisc) return byMisc;
    }

    return undefined;
}

/**
 * Resolves a folder reference (ID, name, path) to a folder ID from the list,
 * or keeps the original trimmed string if non-empty, or returns undefined.
 */
export function resolveContactFolderId(
    wanted: unknown,
    folders: ReadonlyArray<ContactFolderOption>,
): string | undefined {
    if (!wanted || typeof wanted !== 'string') return undefined;
    const trimmed = wanted.trim();
    if (!trimmed) return undefined;
    const matched = findMatchingContactFolder(trimmed, folders);
    return matched ? matched.id : trimmed;
}

/** Resolves a known folder reference, or uses the tenant default for a required assignment. */
export function resolveContactFolderIdOrDefault(
    wanted: unknown,
    folders: ReadonlyArray<ContactFolderOption>,
): string | undefined {
    return findMatchingContactFolder(wanted, folders)?.id ?? resolveDefaultContactFolderId(folders);
}
