export type DashboardStat = {
	label: string;
	value: string;
	accent: 'plum' | 'coral' | 'citrus' | 'sage' | 'berry';
	delta?: string;
};

export type UpcomingSession = {
	id: string;
	name: string;
	next: string;
	status: string;
	tone: 'success';
	notesHref: string;
	calendarHref: string;
};