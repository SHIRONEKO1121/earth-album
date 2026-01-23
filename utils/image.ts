/**
 * Utility to compress images and enforce size limits before uploading to cloud storage.
 */

interface CompressionOptions {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    maxFileSize?: number; // in bytes
}

export const compressImage = async (
    file: File,
    options: CompressionOptions = {}
): Promise<File> => {
    const {
        maxWidth = 2048,
        maxHeight = 2048,
        quality = 0.8,
        maxFileSize = 5 * 1024 * 1024 // 5MB
    } = options;

    // 1. Check if it's even an image
    if (!file.type.startsWith('image/')) {
        throw new Error('File is not an image');
    }

    // 2. Load image into memory
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
                // Calculate new dimensions
                let width = img.width;
                let height = img.height;

                if (width > maxWidth || height > maxHeight) {
                    if (width > height) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    } else {
                        width = Math.round((width * maxHeight) / height);
                        height = maxHeight;
                    }
                }

                // Create canvas
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error('Failed to get canvas context'));
                    return;
                }

                // Draw and compress
                ctx.drawImage(img, 0, 0, width, height);

                // Convert to Blob
                canvas.toBlob(
                    (blob) => {
                        if (!blob) {
                            reject(new Error('Compression failed'));
                            return;
                        }

                        // Check final size
                        if (blob.size > maxFileSize) {
                            // If still too large, we could try reducing quality further, 
                            // but for now let's notify the user if even 0.8 quality at 2K is over 5MB (rare).
                            reject(new Error(`Compressed image is still too large (${(blob.size / 1024 / 1024).toFixed(2)}MB). Max allowed: ${maxFileSize / 1024 / 1024}MB`));
                            return;
                        }

                        // Return as File object
                        const compressedFile = new File([blob], file.name, {
                            type: 'image/jpeg',
                            lastModified: Date.now()
                        });
                        resolve(compressedFile);
                    },
                    'image/jpeg',
                    quality
                );
            };
            img.onerror = () => reject(new Error('Failed to load image'));
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
    });
};
