type ChromaticRefractionProps = { input?: string };

/** Split the actual backdrop samples only where the shared rim map bends light. */
export default function ChromaticRefraction({ input = "SourceGraphic" }: ChromaticRefractionProps) {
  return <>
    <feDisplacementMap in={input} in2="rim" scale="18" xChannelSelector="R" yChannelSelector="G" result="refraction-red" />
    <feDisplacementMap in={input} in2="rim" scale="16" xChannelSelector="R" yChannelSelector="G" result="refraction-green" />
    <feDisplacementMap in={input} in2="rim" scale="14" xChannelSelector="R" yChannelSelector="G" result="refraction-blue" />
    {/* Matrices use straight RGB. Temporary opaque channels avoid screen's alpha union;
        the final mask restores the ordinary refracted backdrop's exact alpha. */}
    <feColorMatrix in="refraction-red" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1" result="channel-red" />
    <feColorMatrix in="refraction-green" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1" result="channel-green" />
    <feColorMatrix in="refraction-blue" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 0 1" result="channel-blue" />
    <feBlend in="channel-red" in2="channel-green" mode="screen" result="channels-rg" />
    <feBlend in="channels-rg" in2="channel-blue" mode="screen" result="channels-rgb" />
    <feComposite in="channels-rgb" in2="refraction-green" operator="in" />
  </>;
}
