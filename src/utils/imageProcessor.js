export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

/**
 * Applies crop, rotation, fine deskew/straighten, and scan enhancement filters.
 * @param {string} originalDataUrl
 * @param {{ rotation: number, straightenDeg: number, filterMode: string, contrast: number, brightness: number, cropRect: {x,y,width,height}|null, maxDimension?: number }} options
 * @returns {Promise<string>}
 */
export async function processScannedImage(originalDataUrl, options) {
  const img = await loadImage(originalDataUrl);
  const maxDim = options.maxDimension ?? 2200;

  // Step 1: Crop on source image
  const crop = options.cropRect ?? { x: 0, y: 0, width: 1, height: 1 };
  const sx = Math.max(0, Math.round(crop.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(crop.y * img.naturalHeight));
  const sw = Math.max(10, Math.round(crop.width * img.naturalWidth));
  const sh = Math.max(10, Math.round(crop.height * img.naturalHeight));

  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const targetW = Math.max(1, Math.round(sw * scale));
  const targetH = Math.max(1, Math.round(sh * scale));

  // Step 2: Handle rotation (90-degree increments + fine straighten)
  const totalDeg = (options.rotation % 360) + options.straightenDeg;
  const rad = (totalDeg * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));

  const outW = Math.max(1, Math.round(targetW * absCos + targetH * absSin));
  const outH = Math.max(1, Math.round(targetW * absSin + targetH * absCos));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return originalDataUrl;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, sx, sy, sw, sh, -targetW / 2, -targetH / 2, targetW, targetH);
  ctx.restore();

  // Step 3: Apply scan filters & contrast/brightness
  const needsPixelPass =
    options.filterMode !== 'original' || options.contrast !== 0 || options.brightness !== 0;

  if (needsPixelPass) {
    const imageData = ctx.getImageData(0, 0, outW, outH);
    const data = imageData.data;
    const brightOffset = options.brightness * 2.2;

    if (options.filterMode === 'magic-bw') {
      const gray = new Uint8ClampedArray(outW * outH);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const contrastFactor = (259 * (options.contrast + 255)) / (255 * (259 - options.contrast));
        let g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        g = contrastFactor * (g - 128) + 128 + brightOffset;
        gray[p] = Math.max(0, Math.min(255, g));
      }

      const integral = new Float64Array((outW + 1) * (outH + 1));
      const stride = outW + 1;
      for (let y = 0; y < outH; y++) {
        let rowSum = 0;
        for (let x = 0; x < outW; x++) {
          rowSum += gray[y * outW + x];
          integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
        }
      }

      const radius = Math.max(12, Math.round(Math.min(outW, outH) / 48));
      for (let y = 0; y < outH; y++) {
        const y1 = Math.max(0, y - radius);
        const y2 = Math.min(outH - 1, y + radius);
        for (let x = 0; x < outW; x++) {
          const x1 = Math.max(0, x - radius);
          const x2 = Math.min(outW - 1, x + radius);
          const count = (x2 - x1 + 1) * (y2 - y1 + 1);
          const sum =
            integral[(y2 + 1) * stride + (x2 + 1)] -
            integral[y1 * stride + (x2 + 1)] -
            integral[(y2 + 1) * stride + x1] +
            integral[y1 * stride + x1];
          const localMean = sum / count;
          const val = gray[y * outW + x];
          let outVal;
          if (val < localMean - 14) {
            outVal = Math.max(0, val * 0.35);
          } else if (val > localMean - 4) {
            outVal = 255;
          } else {
            outVal = Math.min(255, Math.max(0, (val - (localMean - 14)) * 22));
          }
          const idx = (y * outW + x) * 4;
          data[idx] = outVal;
          data[idx + 1] = outVal;
          data[idx + 2] = outVal;
        }
      }
    } else {
      const extraContrast = options.filterMode === 'sharpen' ? 35 : options.filterMode === 'brighten' ? 15 : 0;
      const extraBright = options.filterMode === 'brighten' ? 28 : 0;
      const cf =
        (259 * (options.contrast + extraContrast + 255)) /
        (255 * (259 - (options.contrast + extraContrast)));
      const bo = brightOffset + extraBright;

      for (let i = 0; i < data.length; i += 4) {
        let r = cf * (data[i] - 128) + 128 + bo;
        let g = cf * (data[i + 1] - 128) + 128 + bo;
        let b = cf * (data[i + 2] - 128) + 128 + bo;
        if (options.filterMode === 'sharpen') {
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (lum > 185) { r = Math.min(255, r + 25); g = Math.min(255, g + 25); b = Math.min(255, b + 25); }
          else if (lum < 110) { r = Math.max(0, r - 20); g = Math.max(0, g - 20); b = Math.max(0, b - 20); }
        }
        data[i] = Math.max(0, Math.min(255, r));
        data[i + 1] = Math.max(0, Math.min(255, g));
        data[i + 2] = Math.max(0, Math.min(255, b));
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Generates a sample "rough teacher question paper" canvas image for testing.
 * @param {'science'|'math-hindi'} variant
 * @returns {string} data URL
 */
export function generateSampleRoughPaperImage(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = 1100;
  canvas.height = 1480;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8f5ec';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(130, 165, 215, 0.35)';
  ctx.lineWidth = 1;
  for (let y = 110; y < 1430; y += 44) {
    ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(1060, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(220, 100, 100, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(115, 40); ctx.lineTo(115, 1440); ctx.stroke();

  ctx.fillStyle = '#1d2b4f';

  if (variant === 'science') {
    ctx.font = 'bold 30px "Comic Sans MS", cursive, sans-serif';
    ctx.fillText('Rough Draft - Class 8 Science (Half Yearly)', 140, 82);
    ctx.font = '22px "Comic Sans MS", sans-serif';
    ctx.fillText('Time: 2 Hrs                                        M.M.: 40', 140, 130);
    ctx.font = 'bold 24px "Comic Sans MS", sans-serif';
    ctx.fillText('Section A - Multiple Choice Questions (1 x 4 = 4)', 140, 198);
    ctx.font = '22px "Comic Sans MS", sans-serif';
    ctx.fillText('Q1. Which gas is released during photosynthesis?          [1]', 140, 250);
    ctx.fillText('(a) Nitrogen    (b) Oxygen    (c) Carbon dioxide    (d) Argon', 165, 294);
    ctx.fillText('Q2. The SI unit of force is:                              [1]', 140, 355);
    ctx.fillText('(a) Joule       (b) Pascal    (c) Newton            (d) Watt', 165, 399);
    ctx.font = 'bold 24px "Comic Sans MS", sans-serif';
    ctx.fillText('Section B - Fill in the blanks (1 x 3 = 3)', 140, 470);
    ctx.font = '22px "Comic Sans MS", sans-serif';
    ctx.fillText('Q3. Water boils at _______ degree Celsius.                [1]', 140, 520);
    ctx.fillText('Q4. The powerhouse of the cell is _______.                [1]', 140, 566);
    ctx.fillText('Q5. Metals are good _______ of electricity.               [1]', 140, 612);
    ctx.font = 'bold 24px "Comic Sans MS", sans-serif';
    ctx.fillText('Section C - Match the Following [4]', 140, 686);
    ctx.font = '22px "Comic Sans MS", sans-serif';
    ctx.fillText('1. Rhizobium                 (a) Curd formation', 160, 738);
    ctx.fillText('2. Lactobacillus             (b) Nitrogen fixation', 160, 782);
    ctx.fillText('3. Yeast                     (c) Malaria', 160, 826);
    ctx.fillText('4. Protozoa                  (d) Baking bread', 160, 870);
    ctx.font = 'bold 24px "Comic Sans MS", sans-serif';
    ctx.fillText('Section D - Short & Long Answer Questions', 140, 945);
    ctx.font = '22px "Comic Sans MS", sans-serif';
    ctx.fillText('Q6. Define friction. Write two advantages of friction.    [3]', 140, 998);
    ctx.fillText('Q7. Explain the process of pasteurization of milk.        [3]', 140, 1052);
    ctx.fillText('Q8. Draw a neat labelled diagram of a plant cell and      [5]', 140, 1106);
    ctx.fillText('    explain any three organelles.', 140, 1146);
    ctx.font = 'bold 21px "Comic Sans MS", sans-serif';
    ctx.fillText('                      OR', 140, 1195);
    ctx.font = '22px "Comic Sans MS", sans-serif';
    ctx.fillText('    What are antibiotics? What precautions must be taken', 140, 1240);
    ctx.fillText('    while taking antibiotics?                             [5]', 140, 1284);
  } else {
    ctx.font = 'bold 29px "Segoe UI", sans-serif';
    ctx.fillText('Class 10 Maths / Ganit - Unit Test Rough Paper', 140, 82);
    ctx.font = '22px "Segoe UI", sans-serif';
    ctx.fillText('Time: 1.5 Hours                                    Max Marks: 25', 140, 130);
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.fillText('Section A - Objective Questions', 140, 198);
    ctx.font = '22px "Segoe UI", sans-serif';
    ctx.fillText('Q1. Find the roots of x^2 - 5x + 6 = 0.                  [2]', 140, 250);
    ctx.fillText('(a) 2, 3      (b) -2, -3      (c) 1, 6      (d) -1, 6', 165, 294);
    ctx.fillText('Q2. Value of sin^2(30) + cos^2(30) is:                   [1]', 140, 355);
    ctx.fillText('(a) 0         (b) 1           (c) 1/2       (d) root(3)/2', 165, 399);
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.fillText('Section B - Short Questions (3 marks each)', 140, 470);
    ctx.font = '22px "Segoe UI", sans-serif';
    ctx.fillText('Q3. Prove that root(2) is an irrational number.           [3]', 140, 522);
    ctx.fillText('Q4. Find the 10th term of the AP: 2, 7, 12, ...           [3]', 140, 574);
    ctx.fillText('Q5. Right triangle base=8cm, height=6cm. Find hypotenuse. [4]', 140, 628);
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.fillText('Section C - Case Study / Table Question [6]', 140, 745);
    ctx.font = '22px "Segoe UI", sans-serif';
    ctx.fillText('Q6. Marks of 30 students in Maths:', 140, 796);
    ctx.fillText('    Marks:        0-10   10-20   20-30   30-40', 140, 844);
    ctx.fillText('    Students:      5       8      12       5', 140, 890);
    ctx.fillText('    (i) Find the modal class.                             [2]', 140, 944);
    ctx.fillText('    (ii) Calculate the mean marks.                        [4]', 140, 992);
  }

  return canvas.toDataURL('image/png');
}
