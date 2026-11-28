import assert from 'node:assert/strict';
import test from 'node:test';

import {
    DEFAULT_CONTACT_FOLDER_NAME,
    findMatchingContactFolder,
    resolveContactFolderId,
    resolveContactFolderIdOrDefault,
    resolveDefaultContactFolderId,
} from '../src/lib/contact-folders';

test('prefers the system Other folder over the alphabetically first folder', () => {
    // getFolders() must prefer the explicit Other default.
    const folders = [
        { id: 'clients', name: 'Clients', isSystem: true },
        { id: 'other', name: 'Other', isSystem: true },
    ];

    assert.equal(resolveDefaultContactFolderId(folders), 'other');
    assert.equal(DEFAULT_CONTACT_FOLDER_NAME, 'Other');
});

test('prefers the system Other folder over a user folder with the same name', () => {
    const folders = [
        { id: 'user-other', name: 'Other' },
        { id: 'system-other', name: 'Other', isSystem: true },
    ];

    assert.equal(resolveDefaultContactFolderId(folders), 'system-other');
});

test('matches the Other folder name case-insensitively and ignores padding', () => {
    const folders = [
        { id: 'clients', name: 'Clients', isSystem: true },
        { id: 'other', name: '  other  ' },
    ];

    assert.equal(resolveDefaultContactFolderId(folders), 'other');
});

test('falls back to the first folder when no Other folder exists', () => {
    const folders = [
        { id: 'clients', name: 'Clients', isSystem: true },
        { id: 'family', name: 'Family', isSystem: true },
    ];

    assert.equal(resolveDefaultContactFolderId(folders), 'clients');
});

test('returns undefined when the tenant has no folders', () => {
    assert.equal(resolveDefaultContactFolderId([]), undefined);
});

test('findMatchingContactFolder matches by id, case-insensitive name, and path segments', () => {
    const folders = [
        { id: 'fld_1', name: 'Friends' },
        { id: 'fld_2', name: 'Employees' },
        { id: 'fld_3', name: 'Clients' },
    ];

    assert.equal(findMatchingContactFolder('fld_1', folders)?.id, 'fld_1');
    assert.equal(findMatchingContactFolder('friends', folders)?.id, 'fld_1');
    assert.equal(findMatchingContactFolder('  FRIENDS  ', folders)?.id, 'fld_1');
    assert.equal(findMatchingContactFolder('Workers / Employees', folders)?.id, 'fld_2');
    assert.equal(findMatchingContactFolder('unknown', folders), undefined);
    assert.equal(findMatchingContactFolder('', folders), undefined);
    assert.equal(findMatchingContactFolder(undefined, folders), undefined);
});

test('resolveContactFolderId resolves names to IDs or preserves the reference', () => {
    const folders = [
        { id: 'fld_friends', name: 'Friends' },
    ];

    assert.equal(resolveContactFolderId('Friends', folders), 'fld_friends');
    assert.equal(resolveContactFolderId('fld_friends', folders), 'fld_friends');
    assert.equal(resolveContactFolderId('custom_id', folders), 'custom_id');
    assert.equal(resolveContactFolderId('Friends', []), 'Friends');
    assert.equal(resolveContactFolderId('', folders), undefined);
});

test('resolveContactFolderIdOrDefault rejects unknown folders by using the tenant default', () => {
    const folders = [
        { id: 'clients', name: 'Clients', isSystem: true },
        { id: 'other', name: 'Other', isSystem: true },
    ];

    assert.equal(resolveContactFolderIdOrDefault('friends', folders), 'other');
    assert.equal(resolveContactFolderIdOrDefault('', folders), 'other');
    assert.equal(resolveContactFolderIdOrDefault('clients', folders), 'clients');
    assert.equal(resolveContactFolderIdOrDefault('anything', []), undefined);
});
