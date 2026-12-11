import { NextResponse } from "next/server";
import { ApiOrchestrator } from "@/lib/providers/orchestrator";
import { parseProviderModuleScope } from '@/lib/providers/providerModuleScope';

export const dynamic = "force-dynamic";

export async function GET(req:Request) {
  try {
    const moduleScope=parseProviderModuleScope(new URL(req.url).searchParams.get('module'));
    if(!moduleScope)return NextResponse.json({status:'error',message:'INVALID_PROVIDER_MODULE'},{status:400});
    const orchestrator = new ApiOrchestrator(moduleScope);
    const providers = orchestrator.getProviders();

    const catalog = providers.map((provider) => {
      const details = provider.getCatalogDetails();
      return {
        id: provider.getId(),
        ...details
      };
    });

    return NextResponse.json(
      {
        status: "ok",
        module: moduleScope,
        timestamp: new Date().toISOString(),
        totalProviders: catalog.length,
        catalog
      },
      { status: 200 }
    );
  } catch (error: any) {
    return NextResponse.json(
      {
        status: "error",
        message: error.message || "Failed to retrieve provider catalog"
      },
      { status: 500 }
    );
  }
}
