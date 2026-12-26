/** Inicial de un insumo (verde) o de una preparación o receta (dorado), en lugar de la ilustración de la app. */
export function ItemInitial({ name, prepared, size = 'md' }: { name: string; prepared: boolean; size?: 'sm' | 'md' | 'lg' }) {
    const box = size === 'lg' ? 'h-16 w-16 rounded-[20px] text-2xl' : size === 'sm' ? 'h-10 w-10 rounded-xl text-base' : 'h-11 w-11 rounded-2xl text-lg';
    return (
        <span aria-hidden="true" className={`grid shrink-0 place-items-center font-display font-extrabold ${box} ${prepared ? 'bg-[#F5ECD3] text-[#7A5B12]' : 'bg-[#E7EFE6] text-[#1E4D2B]'}`}>
            {name.trim().charAt(0).toUpperCase() || '·'}
        </span>
    );
}
