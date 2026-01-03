"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function WelcomeMoleculePage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle>Welcome Molecule</CardTitle>
          <CardDescription>
            This is the first molecule in the Pavilion group
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Add your molecule components here to get started with the Pavilion
            collection.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
