'use client';

import { DiscordSDK, patchUrlMappings } from '@discord/embedded-app-sdk';
import { createContext, useContext, useEffect, useState } from 'react';

const DiscordContext = createContext<{ sdk: DiscordSDK | null, user: any | null, isReady: boolean }>({ sdk: null, user: null, isReady: false });

export function useDiscord() {
    return useContext(DiscordContext);
}

export default function DiscordProvider({ children }: { children: React.ReactNode }) {
    const [sdk, setSdk] = useState<DiscordSDK | null>(null);
    const [user, setUser] = useState<any>(null);
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const inDiscord = window.location.ancestorOrigins.length > 0 || document.referrer.includes('discord');
        const clientId = process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID;

        if (clientId && inDiscord) {
            console.log('=== Discord SDK Init ===');
            console.log('Patching URL mappings for /parties -> masterland.ukitke.partykit.dev');

            // CRITICAL: Patch URLs BEFORE creating SDK or any WebSocket
            // This intercepts WebSocket connections to /parties/* and routes through Discord proxy
            patchUrlMappings([
                {
                    prefix: '/parties',
                    target: 'masterland.ukitke.partykit.dev',
                },
            ]);

            const discordSdk = new DiscordSDK(clientId);
            setSdk(discordSdk);

            discordSdk.ready().then(() => {
                console.log('Discord SDK Ready');
                setIsReady(true);
            });
        } else {
            setIsReady(true);
        }
    }, []);

    return (
        <DiscordContext.Provider value={{ sdk, user, isReady }}>
            {children}
        </DiscordContext.Provider>
    );
}
