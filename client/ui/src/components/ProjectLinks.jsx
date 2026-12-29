import { ArrowRightIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/16/solid';
import { BugAntIcon, CheckIcon, HeartIcon, LinkIcon, StarIcon } from '@heroicons/react/20/solid';
import { BugAntIcon as BugOutlineIcon, HeartIcon as HeartOutlineIcon } from '@heroicons/react/24/outline';
import { useState } from 'preact/hooks';
import { useTranslation } from 'react-i18next';
import { FocusButton } from './Item.jsx';
import { copyText } from './alerts/ProblemDialog.jsx';
import { REPOSITORY } from './alerts/report.js';
import { useReport } from './alerts/useReport.js';
import ToolDialog, { DialogButton } from './tools/ToolDialog.jsx';
import '../styles/project.css';

const external = { target: '_blank', rel: 'noopener noreferrer' };

function SupportDialog({ onClose }) {
    const { t } = useTranslation();
    const [copyState, setCopyState] = useState('idle');

    return (
        <ToolDialog
            name="support"
            title={t('project.support.dialogTitle')}
            icon={<HeartIcon aria-hidden="true" />}
            onClose={onClose}
            footer={(
                <>
                    <DialogButton focusKey="tool-support-cancel" onClick={onClose}>{t('alerts.actions.close')}</DialogButton>
                    <DialogButton focusKey="tool-support-copy" onClick={() => copyText(REPOSITORY).then(() => setCopyState('copied'), () => setCopyState('failed'))}>
                        {copyState === 'copied' ? <CheckIcon aria-hidden="true" /> : <LinkIcon aria-hidden="true" />}
                        <span aria-live="polite">{t(`project.support.copy.${copyState}`)}</span>
                    </DialogButton>
                    <a className="alert-btn alert-btn-primary" href={REPOSITORY} {...external}>
                        <StarIcon aria-hidden="true" /><span>{t('project.support.star')}</span>
                    </a>
                </>
            )}
        >
            <p className="alert-text">{t('project.support.message')}</p>
            <p className="alert-text project-ways">{t('project.support.ways')}</p>
            <p className="project-signature">Teoz</p>
        </ToolDialog>
    );
}

/** The two icons in the top bar. */
export function ProjectButtons() {
    const { t } = useTranslation();
    const report = useReport();
    const [open, setOpen] = useState(false);

    return (
        <>
            <a className="dash-icon-button project-button" {...report} aria-label={t('project.issue.title')} data-tip={t('project.issue.title')}>
                <BugAntIcon className="dash-icon" />
            </a>
            <FocusButton className="dash-icon-button project-button project-button-support" focusKey="project-support" aria-haspopup="dialog" aria-label={t('project.support.title')} data-tip={t('project.support.title')} onClick={() => setOpen(true)}>
                <HeartIcon className="dash-icon" />
            </FocusButton>
            {open && <SupportDialog onClose={() => setOpen(false)} />}
        </>
    );
}

/** The same two with an explanation, for the home page. */
export default function ProjectLinks() {
    const { t } = useTranslation();
    const report = useReport();
    const [open, setOpen] = useState(false);
    const copy = id => (
        <span className="dash-help-copy">
            <span className="dash-help-title">{t(`project.${id}.title`)}</span>
            <span className="dash-help-text">{t(`project.${id}.text`)}</span>
        </span>
    );

    return (
        <div className="project-links">
            <a className="dash-help" {...report}>
                <span className="dash-help-icon"><BugOutlineIcon /></span>
                {copy('issue')}
                <ArrowTopRightOnSquareIcon className="dash-card-arrow" />
            </a>
            <FocusButton className="dash-help project-support" focusKey="project-support-card" aria-haspopup="dialog" onClick={() => setOpen(true)}>
                <span className="dash-help-icon"><HeartOutlineIcon /></span>
                {copy('support')}
                <ArrowRightIcon className="dash-card-arrow" />
            </FocusButton>
            {open && <SupportDialog onClose={() => setOpen(false)} />}
        </div>
    );
}
