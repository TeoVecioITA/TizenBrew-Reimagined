import {
    CheckCircleIcon,
    CircleStackIcon,
    CloudArrowDownIcon,
    ExclamationCircleIcon,
    ExclamationTriangleIcon,
    InformationCircleIcon,
    ShieldExclamationIcon,
    SignalSlashIcon,
    TvIcon
} from '@heroicons/react/24/solid';

const icons = {
    info: InformationCircleIcon,
    success: CheckCircleIcon,
    warning: ExclamationTriangleIcon,
    error: ExclamationCircleIcon,
    certificate: ShieldExclamationIcon,
    connection: SignalSlashIcon,
    storage: CircleStackIcon,
    download: CloudArrowDownIcon,
    tv: TvIcon
};

export default function AlertIcon({ name }) {
    const Icon = icons[name] || InformationCircleIcon;
    return <Icon aria-hidden="true" />;
}
