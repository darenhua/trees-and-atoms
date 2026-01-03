"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function WelcomePage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle>Welcome to Pavilion</CardTitle>
          <CardDescription>
            This is the first atom in the Pavilion group
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Add your components here to get started with the Pavilion
            collection.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
