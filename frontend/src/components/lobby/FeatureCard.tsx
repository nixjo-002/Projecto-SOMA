import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

export const FeatureCard = ({ icon, title, description, delay }: { icon: ReactNode, title: string, description: string, delay: number }) => (
    <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay, duration: 0.5 }}
        className="group h-full rounded-[26px] bg-white p-7 shadow-[0_1px_0_rgba(19,37,26,0.06),0_10px_24px_-14px_rgba(19,37,26,0.3)] ring-1 ring-[#1e4d2b]/8 transition-shadow hover:shadow-[0_1px_0_rgba(19,37,26,0.06),0_18px_36px_-16px_rgba(19,37,26,0.4)]"
    >
        <div className="mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-[#faf1d7] text-[#1e4d2b] transition-transform group-hover:-rotate-6 group-hover:scale-105">
            {icon}
        </div>
        <h3 className="font-display text-xl font-bold text-[#143c2b]">{title}</h3>
        <p className="mt-2 leading-relaxed text-[#40594b]">{description}</p>
    </motion.div>
);
