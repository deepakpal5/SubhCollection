function sanitizeSegment(value, fallback) {
  const cleaned = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
}

async function uploadImageToHostinger({ file, category = 'products' }) {
  if (!file || !file.buffer) {
    throw new Error('Image file is required.');
  }

  const uploadUrl = String(process.env.HOSTINGER_UPLOAD_URL || '')
    .replace(/^["']|["']$/g, '')
    .trim();
  const uploadSecret = String(process.env.HOSTINGER_UPLOAD_SECRET || '')
    .replace(/^["']|["']$/g, '')
    .trim();
  const assetBaseUrl = String(
    process.env.PUBLIC_ASSET_BASE_URL || 'https://subhcollection.com/images'
  )
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/, '');

  if (!uploadUrl) {
    throw new Error('HOSTINGER_UPLOAD_URL is not set in environment.');
  }

  const folder = sanitizeSegment(category, 'products');
  const extMatch = (file.originalname || '').match(/\.(png|jpe?g|webp|gif)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
  const baseName = sanitizeSegment(
    (file.originalname || 'subh-item').replace(/\.[^.]+$/, ''),
    'subh-item'
  );
  const filename = `${baseName}-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}.${ext}`;

  const formData = new FormData();
  formData.append('category', folder);
  formData.append('filename', filename);
  if (uploadSecret) {
    formData.append('secret', uploadSecret);
  }

  const blob = new Blob([file.buffer], {
    type: file.mimetype || 'application/octet-stream'
  });
  formData.append('image', blob, filename);

  const headers = {};
  if (uploadSecret) {
    headers['X-Upload-Secret'] = uploadSecret;
  }

  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers,
    body: formData
  });

  const rawText = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const detail =
      (parsed && (parsed.error || parsed.message)) ||
      rawText.replace(/\s+/g, ' ').trim().slice(0, 240);
    throw new Error(`Hostinger image upload failed (${response.status}): ${detail}`);
  }

  const fallbackBase = assetBaseUrl.endsWith('/images')
    ? assetBaseUrl
    : `${assetBaseUrl}/images`;
  const publicUrl =
    (parsed && (parsed.url || parsed.image_url)) || `${fallbackBase}/${folder}/${filename}`;

  return {
    url: publicUrl,
    filename,
    category: folder
  };
}

module.exports = { uploadImageToHostinger };