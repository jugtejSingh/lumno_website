import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { env } from '$env/dynamic/private';

const redis = new Redis({
	url: env.UPSTASH_REDIS_REST_URL,
	token: env.UPSTASH_REDIS_REST_TOKEN
});

// Global per-IP request limit, backed by the Upstash Redis instance we already
// use elsewhere. Sliding window so a burst at the boundary of two fixed
// windows can't double the effective rate.
// The limit is 150 because one page visit costs several requests (page load,
// __data.json, form actions, hover preloads), so 30 was hit by normal use.
export const ratelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.slidingWindow(150, '60 s'),
	analytics: true,
	prefix: 'ratelimit'
});

// Three feedback/issue emails per IP per day (people in one office share an IP) — they land in a human inbox.
export const feedbackRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.fixedWindow(3, '1 d'),
	prefix: 'ratelimit:feedback'
});

// WhatsApp verification codes, keyed by client id. Each send costs a Meta message and
// lands on someone's phone; this also bounds guessing, since every new code gets only
// 5 tries (see phoneVerification.ts).
export const phoneOtpRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.fixedWindow(5, '1 h'),
	prefix: 'ratelimit:phone-otp'
});

// Same codes, keyed by the hashed destination number. The per-client limit alone still
// lets someone send a stranger 5 codes an hour, every hour; this caps any one number.
export const phoneOtpNumberRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.fixedWindow(3, '1 d'),
	prefix: 'ratelimit:phone-otp-number'
});

// Public intake form submissions, keyed by IP. Each one writes a row and emails the
// therapist, so this is tighter than the global limit.
export const intakeSubmitRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.fixedWindow(10, '1 h'),
	prefix: 'ratelimit:intake-submit'
});

// New community posts, keyed by therapist id. Every post lands in every member's feed, so this
// stops one account flooding it; the global per-IP limit doesn't, since one IP can post slowly.
export const communityPostRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.fixedWindow(10, '1 h'),
	prefix: 'ratelimit:community-post'
});

// Community post likes and unlikes together: 10 a minute, keyed by therapist id. Stops a
// script (or fast tapping) flipping likes over and over.
export const communityLikeRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.slidingWindow(10, '60 s'),
	prefix: 'ratelimit:community-like'
});

// Community photo/video upload slots, keyed by therapist id. Each slot lets the browser put a
// file of up to 30 MB in the bucket, so this caps how much one account can upload without posting.
export const communityMediaUploadRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.fixedWindow(40, '1 h'),
	prefix: 'ratelimit:community-media-upload'
});

// Community comments: 10 a minute, keyed by therapist id. Stops a script flooding a post's
// comments.
export const communityCommentRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.slidingWindow(10, '60 s'),
	prefix: 'ratelimit:community-comment'
});

// Community comment edits: 5 a minute, keyed by therapist id. Stops a script rewriting comments over and over.
export const communityCommentEditRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.slidingWindow(5, '60 s'),
	prefix: 'ratelimit:community-comment-edit'
});

// Community post edits: 5 a minute, keyed by therapist id. Stops a script rewriting posts over and over.
export const communityPostEditRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.slidingWindow(5, '60 s'),
	prefix: 'ratelimit:community-post-edit'
});

// Community group creation: 5 an hour, keyed by therapist id. Stops one account spamming groups.
export const communityGroupCreateRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.fixedWindow(5, '1 h'),
	prefix: 'ratelimit:community-group-create'
});

// Community group join/leave: 10 a minute, keyed by therapist id. Stops rapid join/leave flapping.
export const communityGroupMembershipRatelimit = new Ratelimit({
	redis,
	limiter: Ratelimit.slidingWindow(10, '60 s'),
	prefix: 'ratelimit:community-group-membership'
});
