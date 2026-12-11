import { describe, it, expect } from 'vitest';
import {
	MAX_MEDIA_BYTES_PER_POST,
	isWithinPostMediaSizeLimit,
	mediaKindForContentType,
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
