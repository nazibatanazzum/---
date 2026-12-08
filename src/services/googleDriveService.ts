export interface DriveFolderInfo {
  id: string;
  name: string;
  webViewLink?: string;
}

export interface DriveUploadedFile {
  id: string;
  name: string;
  webViewLink?: string;
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (res.status === 401) {
      throw new Error('Google Drive সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় Google Drive সংযুক্ত করুন।');
    }
    throw new Error(`Google Drive ত্রুটি (${res.status}): ${errText.slice(0, 180)}`);
  }
  return res.json();
}

export async function ensureDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<DriveFolderInfo> {
  const escaped = folderName.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : '';
  const q = encodeURIComponent(
    `name='${escaped}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parentClause}`
  );
  const listData = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=5`,
    accessToken
  );
  if (Array.isArray(listData.files) && listData.files.length > 0) {
    return listData.files[0] as DriveFolderInfo;
  }

  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) metadata.parents = [parentId];

  const created = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    }
  );
  return created as DriveFolderInfo;
}

export async function findDriveFileByName(
  accessToken: string,
  folderId: string,
  fileName: string
): Promise<DriveUploadedFile | null> {
  const escaped = fileName.replace(/'/g, "\\'");
  const q = encodeURIComponent(`name='${escaped}' and '${folderId}' in parents and trashed=false`);
  const listData = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=2`,
    accessToken
  );
  if (Array.isArray(listData.files) && listData.files.length > 0) {
    return listData.files[0] as DriveUploadedFile;
  }
  return null;
}

export async function uploadBlobToDrive(
  accessToken: string,
  folderId: string,
  fileName: string,
  blob: Blob,
  mimeType: string,
  existingFileId?: string
): Promise<DriveUploadedFile> {
  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType,
  };
  if (!existingFileId) {
    metadata.parents = [folderId];
  }

  const boundary = `kaligonj_boundary_${Date.now()}`;
  const metadataPart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
    metadata
  )}\r\n`;
  const mediaHeader = `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`;
  const footer = `\r\n--${boundary}--`;

  const bodyBlob = new Blob([metadataPart, mediaHeader, blob, footer], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id,name,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';

  const result = await driveFetch(url, accessToken, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: bodyBlob,
  });

  return result as DriveUploadedFile;
}

export async function listDriveFolderFiles(
  accessToken: string,
  folderId: string
): Promise<Array<{ id: string; name: string; mimeType: string; modifiedTime?: string; webViewLink?: string }>> {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const data = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&pageSize=30`,
    accessToken
  );
  return Array.isArray(data.files) ? data.files : [];
}
