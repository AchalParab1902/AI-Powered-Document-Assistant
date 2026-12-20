export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_MB = 15;
const SIZE = 400; // pixels; twice the largest size shown

// Cuts the middle square out of a picture and makes it small enough to store.
// Drawing it again also removes hidden data, such as where it was taken.
// Throws an error with a message for the user.
export async function toProfilePhoto(file) {
  if (!PHOTO_TYPES.includes(file.type)) throw new Error('Please choose a JPG, PNG or WebP image.');
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) throw new Error(`Please choose an image smaller than ${MAX_PHOTO_MB} MB.`);

  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be read. It may be damaged.');
  }
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(SIZE, side);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; // behind transparent pictures, as JPG has no transparency
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  if (!blob) throw new Error('This image could not be prepared. Please try another one.');
  return blob;
}
