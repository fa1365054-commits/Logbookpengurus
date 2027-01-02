export default function ProfileAvatar({ name, avatarUrl, className = 'size-10' }) {
  const initials = String(name || 'P')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toLocaleUpperCase('id-ID');

  return avatarUrl
    ? <img src={avatarUrl} alt={`Foto profil ${name}`} className={`${className} rounded-full object-cover ring-2 ring-indigo-100`} />
    : <span aria-label={`Avatar ${name}`} className={`${className} inline-grid place-items-center rounded-full bg-[#1e3a8a] font-bold text-white ring-2 ring-indigo-100`}>{initials}</span>;
}
