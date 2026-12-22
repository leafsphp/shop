import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from '@zxing/library';

// The barcodes a shop meets: what Shoply prints on its own labels (Code 128)
// and what manufacturers print on packaging.
const formats = [
    BarcodeFormat.CODE_128,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_39,
    BarcodeFormat.ITF,
];

/**
 * A barcode reader for browsers that have none built in, such as Safari on
 * an iPhone. It is loaded only when the camera is opened in one of those
 * browsers, so nobody else pays for its size.
 *
 * read(source) takes a video, image or canvas and returns the code, or null.
 */
export function createReader() {
    const reader = new MultiFormatReader();
    const hints = new Map();

    hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
    hints.set(DecodeHintType.TRY_HARDER, true);
    reader.setHints(hints);

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    let turn = 0;

    const decode = (width, height) => {
        const { data } = context.getImageData(0, 0, width, height);
        const grey = new Uint8ClampedArray(width * height);

        for (let pixel = 0, at = 0; pixel < grey.length; pixel++, at += 4) {
            grey[pixel] = (data[at] * 77 + data[at + 1] * 150 + data[at + 2] * 29) >> 8;
        }

        try {
            const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(grey, width, height)));

            return reader.decodeWithState(bitmap).getText();
        } catch {
            // nothing readable in this frame
            return null;
        } finally {
            reader.reset();
        }
    };

    return {
        read(source) {
            const fullWidth = source.videoWidth || source.naturalWidth || source.width;
            const fullHeight = source.videoHeight || source.naturalHeight || source.height;

            if (!fullWidth || !fullHeight) {
                return null;
            }

            // a phone camera frame is far bigger than a barcode needs
            const scale = Math.min(1, 1280 / Math.max(fullWidth, fullHeight));
            const width = Math.round(fullWidth * scale);
            const height = Math.round(fullHeight * scale);

            // bars are read along rows, so every other frame is tried on its
            // side for a label held upright
            const sideways = turn++ % 2 === 1;

            if (sideways) {
                canvas.width = height;
                canvas.height = width;
                context.save();
                context.translate(height, 0);
                context.rotate(Math.PI / 2);
                context.drawImage(source, 0, 0, width, height);
                context.restore();

                return decode(height, width);
            }

            canvas.width = width;
            canvas.height = height;
            context.drawImage(source, 0, 0, width, height);

            return decode(width, height);
        },
    };
}
