
export interface ProcessedMediaAttachment {
  type: 'image' | 'audio' | 'document' | 'link';
  mimeType: string;
  base64Data?: string;
  textContent?: string;
  name?: string;
}

async function compressImageFast(
  file: File,
  maxDimension = 1280,
  quality = 0.85
): Promise<ProcessedMediaAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({
          type: 'image',
          mimeType: 'image/jpeg',
          base64Data: compressedDataUrl.split(',')[1],
          name: file.name,
        });
      };
      img.onerror = () => reject(new Error('Image decode failed'));
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

export async function processFileForFastAi(file: File): Promise<ProcessedMediaAttachment> {
  const lowerName = file.name.toLowerCase();
  const isImage = file.type.startsWith('image/');
  const isAudio = file.type.startsWith('audio/');

  const plainTextExtensions = [
    '.txt',
    '.md',
    '.csv',
    '.json',
    '.html',
    '.xml',
    '.js',
    '.ts',
    '.tsx',
    '.py',
    '.rtf',
    '.log',
  ];

  const isPlainText =
    (file.type.startsWith('text/') ||
      plainTextExtensions.some((ext) => lowerName.endsWith(ext))) &&
    !lowerName.endsWith('.pdf');

  if (isPlainText) {
    const rawText = await file.text();
    const cleaned = rawText
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 26000);

    return {
      type: 'document',
      mimeType: 'text/plain',
      textContent: cleaned,
      name: file.name,
    };
  }

  if (isImage) {
    try {
      return await compressImageFast(file);
    } catch {
      // Fallback to raw image
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64Data = dataUrl.split(',')[1];
      const resolvedMime =
        file.type ||
        (lowerName.endsWith('.pdf')
          ? 'application/pdf'
          : lowerName.endsWith('.docx')
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : lowerName.endsWith('.doc')
          ? 'application/msword'
          : 'application/octet-stream');

      resolve({
        type: isImage ? 'image' : isAudio ? 'audio' : 'document',
        mimeType: resolvedMime,
        base64Data,
        name: file.name,
      });
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

 
