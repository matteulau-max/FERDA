export function QuickBanner({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="relative isolate overflow-hidden rounded-xl bg-[#f7e7cd]">
      <img
        src="/fairway.svg"
        className="absolute bottom-0 w-full h-auto -z-10"
        alt=""
        style={{ objectFit: 'cover' }}
      />
      <img
        src="/buddies.webp"
        className="absolute -right-[6%] bottom-0 w-[55%] max-h-full object-contain object-bottom"
        alt=""
      />
      <div className="relative w-[54%] pt-5 pl-4 pb-[37%]">
        <h2 className="font-serif text-[clamp(1.8rem,8vw,2.6rem)] font-bold leading-none text-[#123d23] break-words">
          {title}
        </h2>
        {detail && <p className="mt-2 font-bold">{detail}</p>}
      </div>
    </div>
  )
}
