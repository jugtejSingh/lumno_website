import { describe, it, expect } from 'vitest';
import {
	MAX_MEDIA_BYTES_PER_FILE,
	MAX_MEDIA_BYTES_PER_POST,
	formatMegabytes,
	isWithinPostMediaSizeLimit,
	mediaKindForContentType,
	mediaKindLabel,
	totalMediaBytes
} from '../../src/lib/communityMedia';

const ONE_MEGABYTE = 1024 * 1024;

describe('mediaKindForContentType', () => {
	it('knows the allowed photo and video types', () => {
		expect(mediaKindForContentType('image/jpeg')).toBe('image');
		expect(mediaKindForContentType('image/png')).toBe('image');
		expect(mediaKindForContentType('image/webp')).toBe('image');
		expect(mediaKindForContentType('video/mp4')).toBe('video');
	});

	it('refuses everything else', () => {
		expect(mediaKindForContentType('application/pdf')).toBeNull();
		expect(mediaKindForContentType('video/quicktime')).toBeNull();
		expect(mediaKindForContentType('')).toBeNull();
	});
});

describe('totalMediaBytes', () => {
	it('adds up the sizes', () => {
		expect(totalMediaBytes([])).toBe(0);
		expect(totalMediaBytes([1, 2, 3])).toBe(6);
	});
});

describe('isWithinPostMediaSizeLimit', () => {
	it('allows no files', () => {
		expect(isWithinPostMediaSizeLimit([])).toBe(true);
	});

	it('allows files that add up to exactly the limit', () => {
		expect(isWithinPostMediaSizeLimit([MAX_MEDIA_BYTES_PER_POST])).toBe(true);
		expect(
			isWithinPostMediaSizeLimit([
				10 * ONE_MEGABYTE,
				10 * ONE_MEGABYTE,
				5 * ONE_MEGABYTE,
				5 * ONE_MEGABYTE
			])
		).toBe(true);
	});

	it('refuses files that add up to more than the limit', () => {
		expect(isWithinPostMediaSizeLimit([MAX_MEDIA_BYTES_PER_POST + 1])).toBe(false);
		expect(isWithinPostMediaSizeLimit([20 * ONE_MEGABYTE, 10 * ONE_MEGABYTE, 1])).toBe(false);
	});

	it('treats photos and videos the same: 4 videos of 8 MB is too much', () => {
		const fourVideos = [8 * ONE_MEGABYTE, 8 * ONE_MEGABYTE, 8 * ONE_MEGABYTE, 8 * ONE_MEGABYTE];
		expect(isWithinPostMediaSizeLimit(fourVideos)).toBe(false);
	});
});

describe('MAX_MEDIA_BYTES_PER_FILE', () => {
	it('lets one file use the whole post allowance', () => {
		expect(MAX_MEDIA_BYTES_PER_FILE).toBe(MAX_MEDIA_BYTES_PER_POST);
	});
});

describe('formatMegabytes', () => {
	it('says "under 1 MB" for small files, whichever way it rounds', () => {
		expect(formatMegabytes(40 * 1024, 'up')).toBe('under 1 MB');
		expect(formatMegabytes(40 * 1024, 'down')).toBe('under 1 MB');
	});

	it('shows 0 as 0 MB', () => {
		expect(formatMegabytes(0, 'up')).toBe('0 MB');
	});

	it('drops ".0" from whole numbers', () => {
		expect(formatMegabytes(30 * ONE_MEGABYTE, 'up')).toBe('30 MB');
		expect(formatMegabytes(30 * ONE_MEGABYTE, 'down')).toBe('30 MB');
	});

	it('rounds sizes up, so a file is never shown as smaller than it is', () => {
		// 30.04 MB must not be shown as "30 MB" when the limit is 30 MB
		expect(formatMegabytes(30.04 * ONE_MEGABYTE, 'up')).toBe('30.1 MB');
		expect(formatMegabytes(18.41 * ONE_MEGABYTE, 'up')).toBe('18.5 MB');
	});

	it('rounds space left down, so it never promises more room than there is', () => {
		expect(formatMegabytes(18.49 * ONE_MEGABYTE, 'down')).toBe('18.4 MB');
		expect(formatMegabytes(1.99 * ONE_MEGABYTE, 'down')).toBe('1.9 MB');
	});
});

describe('mediaKindLabel', () => {
	it('uses the words people see', () => {
		expect(mediaKindLabel('image')).toBe('photo');
		expect(mediaKindLabel('video')).toBe('video');
	});
});
