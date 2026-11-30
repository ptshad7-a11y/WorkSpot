import { useState } from "react";

function cropAndResize(file, zoom, xPosition, yPosition) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.onload = () => { image.src = reader.result; };
    image.onerror = () => reject(new Error(`Could not open ${file.name}.`));
    image.onload = () => {
      const side = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
      const sourceX = (image.naturalWidth - side) * xPosition / 100;
      const sourceY = (image.naturalHeight - side) * yPosition / 100;
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 720;
      canvas.getContext("2d").drawImage(image, sourceX, sourceY, side, side, 0, 0, 720, 720);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    reader.readAsDataURL(file);
  });
}

export default function ImageUploader({ images, onChange }) {
  const [zoom, setZoom] = useState(1);
  const [xPosition, setXPosition] = useState(50);
  const [yPosition, setYPosition] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function addFiles(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (images.length + files.length > 5) {
      setError("Choose up to five images in total.");
      return;
    }
    if (files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024)) {
      setError("Use JPEG, PNG, or WebP images under 12 MB each.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const cropped = await Promise.all(files.map((file) => cropAndResize(file, zoom, xPosition, yPosition)));
      onChange([...images, ...cropped]);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="image-uploader">
    <div className="field"><label>Product images (up to 5)</label><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addFiles} disabled={busy || images.length >= 5} /><small>Images are center-cropped to a square and resized to 720 × 720 before upload.</small></div>
    <div className="crop-controls">
      <label>Zoom <input type="range" min="1" max="2.5" step="0.05" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label>
      <label>Horizontal crop <input type="range" min="0" max="100" value={xPosition} onChange={(event) => setXPosition(Number(event.target.value))} /></label>
      <label>Vertical crop <input type="range" min="0" max="100" value={yPosition} onChange={(event) => setYPosition(Number(event.target.value))} /></label>
    </div>
    {busy && <p className="muted">Cropping and resizing images…</p>}
    {error && <p className="form-error">{error}</p>}
    {!!images.length && <div className="image-preview-grid">{images.map((image, index) => <figure key={`${image.slice(0, 80)}-${index}`}><img src={image} alt={`Product image ${index + 1}`} /><button type="button" onClick={() => onChange(images.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove image ${index + 1}`}>×</button></figure>)}</div>}
  </div>;
}
