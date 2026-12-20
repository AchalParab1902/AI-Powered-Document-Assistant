import api from './client';

// Both return the updated user. An empty username removes it.
export async function updateProfile(changes) {
  const { data } = await api.patch('/profile', changes);
  return data.data.user;
}

export async function uploadPhoto(blob) {
  const form = new FormData();
  form.append('photo', blob, 'photo.jpg');
  const { data } = await api.put('/profile/photo', form);
  return data.data.user;
}

export async function deletePhoto() {
  const { data } = await api.delete('/profile/photo');
  return data.data.user;
}

// As a data: address. The photo is private, so an <img> cannot load it by itself.
export async function getPhotoUrl() {
  const { data } = await api.get('/profile/photo', { responseType: 'blob' });
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(data);
  });
}
