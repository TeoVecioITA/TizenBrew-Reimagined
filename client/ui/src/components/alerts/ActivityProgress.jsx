import { useTranslation } from 'react-i18next';
import { textValues } from './problems.js';

export default function ActivityProgress({ activity }) {
    const { t } = useTranslation();
    const { progress } = activity;

    return (
        <div className="alert-activity">
            <p className="alert-activity-title">{t(activity.isRemoval ? 'alerts.removingApp' : 'alerts.installingApp', textValues(t, { app: activity.app }))}</p>
            <p className="alert-activity-status">{t(activity.status)}</p>
            <div
                className="alert-progress"
                role="progressbar"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={progress}
                aria-label={t('alerts.progress')}
            >
                <span style={{ width: `${progress}%` }} />
            </div>
            <p className="alert-activity-hint">{t('alerts.keepTvOn')}</p>
        </div>
    );
}
