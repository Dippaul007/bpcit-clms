import { NotificationChannel, NotificationType } from "@prisma/client";
import { prisma } from "../config/prisma";

export async function sendInAppNotification(params: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
}) {
  return prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      channel: NotificationChannel.IN_APP,
      title: params.title,
      message: params.message,
      deliveredAt: new Date(),
    },
  });
}
