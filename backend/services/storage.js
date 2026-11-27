// Persistent file storage in MongoDB GridFS (works on ephemeral hosts like Render, no extra service).
const mongoose = require('mongoose');
const { Readable } = require('stream');

let bucket;
function getBucket() {
  if (!bucket || bucket.s?.db !== mongoose.connection.db) {
    bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });
  }
  return bucket;
}

function saveFile(buffer, { filename, contentType, ownerId, kind, isPublic = false }) {
  return new Promise((resolve, reject) => {
    const stream = getBucket().openUploadStream(filename, { metadata: { ownerId: String(ownerId), kind, public: isPublic, contentType } });
    Readable.from(buffer).pipe(stream).on('error', reject).on('finish', () => resolve(stream.id));
  });
}

async function findFile(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const [file] = await getBucket().find({ _id: new mongoose.Types.ObjectId(String(id)) }).toArray();
  return file || null;
}

const openDownload = (id) => getBucket().openDownloadStream(new mongoose.Types.ObjectId(String(id)));

async function deleteFile(id) {
  if (!id) return;
  try { await getBucket().delete(new mongoose.Types.ObjectId(String(id))); } catch { /* already gone */ }
}

async function deleteFilesOf(ownerId) {
  const files = await getBucket().find({ 'metadata.ownerId': String(ownerId) }).toArray();
  await Promise.all(files.map((f) => deleteFile(f._id)));
}

async function setPublic(id, isPublic) {
  if (!id) return;
  await mongoose.connection.db.collection('uploads.files').updateOne({ _id: new mongoose.Types.ObjectId(String(id)) }, { $set: { 'metadata.public': isPublic } });
}

module.exports = { saveFile, findFile, openDownload, deleteFile, deleteFilesOf, setPublic };
