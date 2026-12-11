"use client";

import React from 'react';
import {useOrganizationOrdinaryClient} from '../organizationLayoutOrdinaryUiContext';
import {PandillasUI, type OrganizationLoadProvider, type OrganizationSaveProvider} from '../pandillas.ui';
import type {OrganizationTransportHandler} from '../organizationLayoutTransport';
import {createOrganizationLayoutHttpClient} from '../organizationLayoutHttpClient';

/** Inert by default. Explicit dependencies belong to a separately authorized
 * composition root; this mount supplies no host, transport, authority or mocks.
 */
export type PandillasOrganizationMountProps = Omit<NonNullable<React.ComponentProps<typeof PandillasUI>>,
  'organizationLoadProvider' | 'organizationSaveProvider' | 'organizationTransport'> & {
    organizationProviders?: Readonly<{load: OrganizationLoadProvider; save?: OrganizationSaveProvider}>;
    organizationTransport?: OrganizationTransportHandler;
    /** Explicit approved isolated origin only; no environment/default activation. */
    organizationHttpOrigin?: string;
  };

export function PandillasOrganizationMount({organizationProviders, organizationTransport, organizationHttpOrigin, ...props}: PandillasOrganizationMountProps) {
  const ordinary = useOrganizationOrdinaryClient();
  if(ordinary && (organizationHttpOrigin||organizationProviders||organizationTransport||props.organizationIsolatedPorts||props.organizationDocumentaryProvider))throw Error('ORGANIZATION_COMPOSITION_AMBIGUOUS');
  const http = React.useMemo(() => organizationHttpOrigin && typeof globalThis.fetch === 'function'
    ? createOrganizationLayoutHttpClient({origin: organizationHttpOrigin, fetch: globalThis.fetch.bind(globalThis)}) : undefined,
    [organizationHttpOrigin]);
  const load = typeof organizationProviders?.load === 'function' ? organizationProviders.load : undefined;
  const save = load && typeof organizationProviders?.save === 'function' ? organizationProviders.save : undefined;
  return <PandillasUI {...props} organizationLoadProvider={load} organizationSaveProvider={save}
    organizationDocumentaryProvider={ordinary?.documentary??props.organizationDocumentaryProvider} organizationSelectionTransport={ordinary?.selection} organizationOrdinaryMode={!!ordinary}
    organizationTransport={ordinary?.layout ?? (typeof organizationTransport==='function'?organizationTransport:http)} />;
}
